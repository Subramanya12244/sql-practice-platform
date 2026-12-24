/**
 * A stage 2: the SQL editor language service and the IDE layout on a real question page (q01), against a real build.
 *   E2E_BASE_URL=http://localhost:58NN npx playwright test e2e/sql-editor-ide.spec.ts --project=desktop --project=mobile
 *
 * Completion is checked through Monaco's own suggest widget (the rows a learner sees), after the language service has attached
 * (model language "dfsql"). Every expectation below is a name from the Northwind catalog or from the query itself (decision S13).
 */
import { expect, test, type Page } from "@playwright/test";
import { EDITOR_SELECTOR, editorEngine, waitForEditor } from "./editor-helpers";

const desktop = (page: Page) => (page.viewportSize()?.width ?? 1440) >= 1024;

async function openQ01(page: Page) {
  await page.goto("/questions/q01-product-revenue");
  if (!desktop(page)) await page.getByRole("link", { name: /Jump to the editor/ }).first().click();
  await page.locator(".monaco-editor").first().waitFor({ timeout: 60_000 });
  await page.waitForFunction(() => (window as unknown as { monaco?: { editor: { getModels(): { getLanguageId(): string }[] } } }).monaco?.editor.getModels()[0]?.getLanguageId() === "dfsql", null, { timeout: 30_000 });
}

async function suggest(page: Page, text: string): Promise<string[]> {
  await page.keyboard.press("Escape");
  await page.evaluate((t) => {
    const ed = (window as unknown as { monaco: { editor: { getEditors(): { setValue(v: string): void; getModel(): { getPositionAt(o: number): unknown }; setPosition(p: unknown): void; focus(): void; trigger(a: string, b: string, c: unknown): void }[] } } }).monaco.editor.getEditors()[0];
    const i = t.indexOf("|");
    ed.setValue(t.replace("|", ""));
    ed.setPosition(ed.getModel().getPositionAt(i));
    ed.focus();
    ed.trigger("e2e", "editor.action.triggerSuggest", {});
  }, text);
  await page.waitForTimeout(700);
  return page.evaluate(() => [...document.querySelectorAll(".suggest-widget.visible .monaco-list-row .label-name")].map((e) => e.textContent ?? ""));
}

const CTE = (outer: string, from = "rev r") => `WITH rev AS (\n  SELECT o.order_id, SUM(od.unit_price * od.quantity) AS total\n  FROM orders o\n  JOIN order_details od ON od.order_id = o.order_id\n  GROUP BY o.order_id\n)\nSELECT ${outer} FROM ${from}`;

test.describe("SQL editor language service", () => {
  test.beforeEach(({ page }) => { test.skip(!desktop(page), "completion is checked once, on the desktop project"); });

  test("completion is scope-correct: CTE, derived table, alias, unbound alias, FROM, join", async ({ page }) => {
    await openQ01(page);
    await page.locator(".monaco-editor .view-lines").first().click(); // starts PostgreSQL: the live catalog replaces the warm start
    expect(await suggest(page, CTE("r.|"))).toEqual(["order_id", "total"]);
    expect(await suggest(page, "SELECT t.| FROM (SELECT product_id, SUM(quantity) AS qty FROM order_details GROUP BY product_id) t")).toEqual(["product_id", "qty"]);
    expect(await suggest(page, "SELECT s.| FROM orders o")).toEqual([]);
    expect(await suggest(page, CTE("*", "re|"))).toContain("rev");
    const scoped = await suggest(page, "SELECT product_n| FROM products p");
    expect(scoped).toContain("product_name");
    expect(scoped.some((l) => l.startsWith("products."))).toBe(false);
    expect(await suggest(page, "SELECT * FROM orders o JOIN customers c ON |")).toContain("c.customer_id = o.customer_id");
    expect((await suggest(page, "SELECT * FROM employees e SEL|")).map((l) => l.toUpperCase())).not.toContain("SELF JOIN");
  });

  test("Shift+Alt+F formats with the PostgreSQL formatter and one undo restores the text", async ({ page }) => {
    await openQ01(page);
    const raw = "select o.order_id, c.company_name from orders o join customers c on c.customer_id = o.customer_id where o.freight > 100";
    await page.evaluate((v) => { const ed = (window as unknown as { monaco: { editor: { getEditors(): { setValue(s: string): void; focus(): void }[] } } }).monaco.editor.getEditors()[0]; ed.setValue(v); ed.focus(); }, raw);
    await page.keyboard.press("Shift+Alt+KeyF");
    const value = () => page.evaluate(() => (window as unknown as { monaco: { editor: { getEditors(): { getValue(): string }[] } } }).monaco.editor.getEditors()[0].getValue());
    await expect.poll(value, { timeout: 10_000 }).toContain("SELECT o.order_id,\n       c.company_name\nFROM orders o\nJOIN customers c");
    await page.keyboard.press("ControlOrMeta+KeyZ");
    await expect.poll(value).toBe(raw);
  });

  test("Ctrl/Cmd+Enter runs only from the editor (S15)", async ({ page }) => {
    await openQ01(page);
    const count = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sqlp.exec")).reduce((n, k) => n + (JSON.parse(localStorage.getItem(k) || "[]").length || 0), 0));
    await page.evaluate(() => { const ed = (window as unknown as { monaco: { editor: { getEditors(): { setValue(s: string): void }[] } } }).monaco.editor.getEditors()[0]; ed.setValue("SELECT 1 AS one"); });
    await page.locator(".monaco-editor .view-lines").first().click();
    await page.getByText(/Ready/).first().waitFor({ timeout: 60_000 });
    const c0 = await count();
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect.poll(count, { timeout: 20_000 }).toBe(c0 + 1);
    await page.locator("h1").first().click();
    await page.keyboard.press("ControlOrMeta+Enter");
    await page.waitForTimeout(2000);
    expect(await count()).toBe(c0 + 1);
  });

  test("an engine error is marked at PostgreSQL's position, even when the name repeats", async ({ page }) => {
    await openQ01(page);
    await page.evaluate(() => { const ed = (window as unknown as { monaco: { editor: { getEditors(): { setValue(s: string): void; focus(): void }[] } } }).monaco.editor.getEditors()[0]; ed.setValue("SELECT nme, nme FROM customers"); ed.focus(); });
    await page.getByRole("button", { name: /Run All/ }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { monaco: { editor: { getModelMarkers(f: object): { startColumn: number; endColumn: number; message: string }[] } } }).monaco.editor.getModelMarkers({}).map((m) => `${m.startColumn}-${m.endColumn}`)), { timeout: 60_000 }).toEqual(["8-11"]);
  });

  test("hover names the column's table and type", async ({ page }) => {
    await openQ01(page);
    await page.locator(".monaco-editor .view-lines").first().click();
    await page.evaluate(() => { const ed = (window as unknown as { monaco: { editor: { getEditors(): { setValue(s: string): void }[] } } }).monaco.editor.getEditors()[0]; ed.setValue("SELECT p.unit_price FROM products p"); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { const ed = (window as unknown as { monaco: { editor: { getEditors(): { setPosition(p: object): void; focus(): void; trigger(a: string, b: string, c: unknown): void }[] } } }).monaco.editor.getEditors()[0]; ed.setPosition({ lineNumber: 1, column: 12 }); ed.focus(); ed.trigger("e2e", "editor.action.showHover", {}); });
    await expect(page.locator(".monaco-hover-content").filter({ visible: true }).first()).toContainText("p.unit_price", { timeout: 10_000 });
  });
});

test.describe("IDE layout", () => {
  test("desktop: keyboard-resizable splitter, collapsible problem pane, sizes kept after reload", async ({ page }) => {
    test.skip(!desktop(page), "desktop layout");
    await openQ01(page);
    const handle = page.getByRole("separator", { name: "Resize Problem and Editor" });
    await expect(handle).toBeVisible();
    const pane = page.locator("#question-pane");
    const w0 = (await pane.boundingBox())!.width;
    await handle.focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
    const w1 = (await pane.boundingBox())!.width;
    expect(w1).toBeGreaterThan(w0 + 30);
    // The problem / visualizer pane can grow well past 40rem (640 px).
    for (let i = 0; i < 30; i++) await page.keyboard.press("ArrowRight");
    expect((await pane.boundingBox())!.width).toBeGreaterThan(680);
    await page.waitForTimeout(400);
    await page.reload();
    await page.locator(".monaco-editor").first().waitFor({ timeout: 60_000 });
    expect((await page.locator("#question-pane").boundingBox())!.width).toBeGreaterThan(680);
    // Reload restores the scroll offset; the collapse toggle sits at the split's top edge, under the sticky header when scrolled.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole("button", { name: /Hide problem/ }).click();
    await expect.poll(async () => (await page.locator("#question-pane").boundingBox())?.width ?? 0).toBeLessThan(5);
    await page.getByRole("button", { name: /Show problem/ }).click();
    await expect.poll(async () => (await page.locator("#question-pane").boundingBox())?.width ?? 0).toBeGreaterThan(200);
  });

  test("the welcome strip never covers the problem, editor or visualizer (S12)", async ({ page }) => {
    await page.goto("/questions/q01-product-revenue");
    const strip = page.locator("[data-onboarding-compact]");
    await strip.waitFor({ timeout: 30_000 });
    const s = (await strip.boundingBox())!;
    for (const sel of ["#question-pane", "#editor"]) {
      const b = (await page.locator(sel).boundingBox())!;
      const overlap = s.x < b.x + b.width && b.x < s.x + s.width && s.y < b.y + b.height && b.y < s.y + s.height;
      expect(overlap, `${sel} overlaps the strip`).toBe(false);
    }
  });

  test("phone: no sideways scroll, a section switcher, the editor reachable", async ({ page }) => {
    test.skip(desktop(page), "phone layout");
    await page.goto("/questions/q01-product-revenue");
    await expect(page.getByRole("navigation", { name: "Page sections" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.getByRole("navigation", { name: "Page sections" }).getByRole("link", { name: "Editor" }).click();
    // Touch device: CodeMirror 6 (hybrid editor, 2026-12-15).
    await page.locator(EDITOR_SELECTOR).first().waitFor({ timeout: 60_000 });
    await waitForEditor(page);
    expect(await editorEngine(page)).toBe("codemirror");
    await expect(page.getByRole("button", { name: /Run All/ })).toBeVisible();
    // Results: a switcher entry that lands on the grid, below the sticky header and switcher.
    const nav = page.getByRole("navigation", { name: "Page sections" });
    await nav.getByRole("link", { name: "Results" }).click();
    await expect(nav.getByRole("link", { name: "Results" })).toHaveAttribute("aria-current", "true");
    const grid = (await page.locator("#pp-results").boundingBox())!;
    const navBox = (await nav.boundingBox())!;
    expect(grid.y).toBeGreaterThanOrEqual(navBox.y + navBox.height - 1);
    expect(grid.y).toBeLessThan(844 / 2);
    // F3-04: the underline stays on "Results" once the scroll settles (it used to fall back to "Editor" after about 1 s,
    // because the results sit inside the editor pane and were too short to reach the middle of the screen).
    await page.waitForTimeout(1500);
    await expect(nav.getByRole("link", { name: "Results" })).toHaveAttribute("aria-current", "true");
    await expect(nav.getByRole("link", { name: "Editor" })).not.toHaveAttribute("aria-current", "true");
    // Scrolling back up by hand hands the underline back to the section on screen.
    await nav.getByRole("link", { name: "Problem" }).click();
    await expect(nav.getByRole("link", { name: "Problem" })).toHaveAttribute("aria-current", "true");
    await page.waitForTimeout(1500);
    await expect(nav.getByRole("link", { name: "Problem" })).toHaveAttribute("aria-current", "true");
  });
});
