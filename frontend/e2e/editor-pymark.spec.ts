import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/**
 * Python error markers (audit A-19) with real Pyodide on the desktop Monaco editor: a run error marks the exact token (in the file
 * Python names, in a multi-file workspace), and the syntax check while typing marks a SyntaxError once Python is loaded, clears it
 * when fixed, never downloads Python by itself and records nothing. Run: E2E_BASE_URL=http://localhost:5193 npx playwright test
 * e2e/editor-pymark.spec.ts --project=desktop (needs the Pyodide CDN).
 */
test.describe.configure({ timeout: 300_000 });

const SLUG = "cart-line-total";
type Marker = { owner: string; startLineNumber: number; startColumn: number; endLineNumber: number; endColumn: number; message: string };
const markers = (page: Page, owner: string) =>
  page.evaluate((o) => (window as unknown as { monaco: { editor: { getModelMarkers: (f: { owner: string }) => Marker[] } } }).monaco.editor.getModelMarkers({ owner: o }), owner);
/** Types like a learner: the change goes through the editor, so the page's state (and the syntax check) sees it. */
const setCode = (page: Page, code: string) =>
  page.evaluate((c) => (window as unknown as { monaco: { editor: { getModels: () => { setValue: (v: string) => void }[] } } }).monaco.editor.getModels()[0].setValue(c), code);
const markedText = (page: Page, m: Marker) =>
  page.evaluate((mk) => (window as unknown as { monaco: { editor: { getModels: () => { getValueInRange: (r: object) => string }[] } } }).monaco.editor.getModels()[0].getValueInRange(mk), m);

test.skip(({ isMobile }) => isMobile, "desktop keeps Monaco; touch devices get the CodeMirror editor");

test("run errors mark the token; the syntax check marks and clears without downloading Python or counting an attempt", async ({ page }) => {
  const problems: string[] = [];
  // React hydration errors #418/#423/#425 are a known issue on main too: a saved multi-file workspace renders differently from the
  // prerendered page, and React recovers with a client render. That is not what this spec checks, so they are left out here.
  page.on("pageerror", (e) => { if (e.message !== "Canceled" && !/Minified React error #(418|423|425)\b/.test(e.message)) problems.push(e.message); });
  page.on("dialog", (d) => { void d.accept(); });
  const pyodideRequests: string[] = [];
  page.on("request", (r) => { if (/pyodide/.test(r.url())) pyodideRequests.push(r.url()); });

  // A multi-file workspace: main.py imports helpers.py, which fails.
  await page.addInitScript((slug) => {
    if (sessionStorage.getItem("pymark.seeded")) return;
    sessionStorage.setItem("pymark.seeded", "1");
    localStorage.setItem(`sqlp.py.workspace.${slug}`, JSON.stringify({
      "solution.py": "def cart_total(items):\n    return 0\n",
      "main.py": "import helpers\nprint(helpers.first([]))\n",
      "helpers.py": "def first(xs):\n    label = 'é'\n    return label + xs[0]\n",
    }));
  }, SLUG);
  await page.goto(`/practice/python/${SLUG}`);
  await page.locator(".monaco-editor").first().waitFor({ timeout: 60_000 });

  // Before any run: a syntax error typed is not checked, and Python is not downloaded for it.
  await setCode(page, "def cart_total(items:\n    return 0\n");
  await page.waitForTimeout(1500);
  expect(await markers(page, "py-syntax")).toEqual([]);
  expect(pyodideRequests, "typing never starts the ~10 MB Python download").toEqual([]);

  // Run solution.py with a runtime error: only the failing expression is marked, not the line.
  await setCode(page, "def cart_total(items):\n    return items[0]['qty'] * 'x' + 1\n\nprint(cart_total([{'qty': 2.5}]))\n");
  await page.getByRole("button", { name: /Run Script/ }).click();
  await expect(page.getByLabel("Console Output")).toContainText("TypeError", { timeout: 180_000 });
  await expect.poll(async () => (await markers(page, "run")).length, { timeout: 10_000 }).toBe(1);
  const [run] = await markers(page, "run");
  expect(await markedText(page, run)).toBe("items[0]['qty'] * 'x'");
  expect(run.message).toMatch(/^TypeError/);
  const attempts = await page.evaluate(() => localStorage.getItem("sqlp.public.progress"));

  // Python is loaded now: a syntax error is marked after the pause in typing, at the token, and cleared when fixed.
  await setCode(page, "def cart_total(items:\n    return 0\n");
  await expect.poll(async () => (await markers(page, "py-syntax")).length, { timeout: 10_000 }).toBe(1);
  const [syn] = await markers(page, "py-syntax");
  expect(syn.startLineNumber).toBe(1);
  expect(await markedText(page, syn)).toBe("(");
  expect(syn.message).toMatch(/SyntaxError: '\(' was never closed/);
  await setCode(page, "def cart_total(items):\n    return 0\n");
  await expect.poll(async () => (await markers(page, "py-syntax")).length, { timeout: 10_000 }).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem("sqlp.public.progress")), "a syntax check is not an attempt").toBe(attempts);

  // Multi-file: run main.py; the error is in helpers.py, so helpers.py shows the marker and main.py does not.
  await page.locator("li", { hasText: /^\s*main\.py\s*$/ }).first().click();
  await page.getByRole("button", { name: /Run Script/ }).click();
  await expect(page.getByLabel("Console Output")).toContainText("IndexError", { timeout: 60_000 });
  await page.waitForTimeout(300);
  expect(await markers(page, "run")).toEqual([]);
  await page.locator("li", { hasText: /^\s*helpers\.py\s*$/ }).first().click();
  await expect.poll(async () => (await markers(page, "run")).length, { timeout: 10_000 }).toBe(1);
  const [inHelpers] = await markers(page, "run");
  expect(inHelpers.startLineNumber).toBe(3);
  expect(await markedText(page, inHelpers)).toBe("xs[0]");
  expect(problems).toEqual([]);
});
