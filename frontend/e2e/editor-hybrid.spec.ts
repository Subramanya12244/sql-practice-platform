/**
 * Hybrid editor (owner decision 2026-12-15): CodeMirror 6 on touch devices, Monaco on desktop, overrides `?editor=` and
 * localStorage `sqlp.editor.engine`. On the real question page (q01):
 *   E2E_BASE_URL=http://localhost:5191 npx playwright test e2e/editor-hybrid.spec.ts --project=desktop --project=mobile
 *
 * mobile  : the phone types with the keyboard, picks a completion, runs with the Run button and sees the rows; Monaco never loads.
 * desktop : Monaco by default; `?editor=codemirror` gives the same language service in CodeMirror (scope-aware completion, hover,
 *           engine error marker, format + undo, Ctrl/Cmd+Enter only from the editor).
 */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { EDITOR_SELECTOR, editorDiagnostics, editorEngine, focusEditorAt, getEditorText, setEditorText, suggestAt, waitForEditor } from "./editor-helpers";

const small = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768;

async function openQ01(page: Page, query = "") {
  await page.goto(`/questions/q01-product-revenue${query}`);
  if (small(page)) await page.getByRole("navigation", { name: "Page sections" }).getByRole("link", { name: "Editor" }).click();
  await waitForEditor(page);
}

const CTE = (outer: string, from = "rev r") => `WITH rev AS (\n  SELECT o.order_id, SUM(od.unit_price * od.quantity) AS total\n  FROM orders o\n  JOIN order_details od ON od.order_id = o.order_id\n  GROUP BY o.order_id\n)\nSELECT ${outer} FROM ${from}`;

test.describe("hybrid editor", () => {
  test("phone: CodeMirror, typed with the keyboard, a completion picked, Run All shows the rows; Monaco is never downloaded", async ({ page }) => {
    test.skip(!small(page), "mobile project");
    const monacoRequests: string[] = [];
    page.on("request", (r) => { if (/npm\/monaco-editor@|\/min\/vs\//.test(r.url())) monacoRequests.push(r.url()); });
    await openQ01(page);
    expect(await editorEngine(page)).toBe("codemirror");
    await expect(page.locator(".monaco-editor")).toHaveCount(0);
    const content = page.locator(".cm-content").first();
    await expect(content).toHaveAttribute("aria-label", "SQL editor");

    // Clear the starter and type like a learner: tap the editor, then the keyboard.
    await setEditorText(page, "");
    await content.tap();
    await page.keyboard.type("SELECT product_name FROM prod", { delay: 30 });
    const option = page.locator(".cm-tooltip-autocomplete li").filter({ hasText: /^products/ }).first();
    await expect(option).toBeVisible({ timeout: 10_000 });
    await option.tap();
    await expect.poll(() => getEditorText(page)).toBe("SELECT product_name FROM products");
    await page.keyboard.type(" ORDER BY product_name LIMIT 3", { delay: 20 });
    await page.keyboard.press("Escape");
    expect(await getEditorText(page)).toBe("SELECT product_name FROM products ORDER BY product_name LIMIT 3");

    await page.getByRole("button", { name: /Run All/ }).click();
    const rows = page.locator("#pp-results table:has(th:text-is('#')) tbody tr");
    await expect(rows).toHaveCount(3, { timeout: 90_000 });
    await expect(page.locator("#pp-results")).toContainText("Alice Mutton");
    expect(monacoRequests, "no Monaco download on a touch device").toEqual([]);
    // The text is the caller's state: PracticePanel saves it as the draft (600 ms after the last edit) and restores it on reload.
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("sqlp.public.progress") || "{}")?.questions?.["1"]?.lastSql ?? null);
    await expect.poll(saved, { timeout: 15_000 }).toBe("SELECT product_name FROM products ORDER BY product_name LIMIT 3");
    await page.reload();
    if (small(page)) await page.getByRole("navigation", { name: "Page sections" }).getByRole("link", { name: "Editor" }).click();
    await waitForEditor(page);
    // The page restores the draft in an effect after the editor mounts.
    await expect.poll(() => getEditorText(page), { timeout: 15_000 }).toBe("SELECT product_name FROM products ORDER BY product_name LIMIT 3");
  });

  test("phone: ?editor=monaco still forces Monaco", async ({ page }) => {
    test.skip(!small(page), "mobile project");
    await openQ01(page, "?editor=monaco");
    expect(await editorEngine(page)).toBe("monaco");
    await expect(page.locator(".monaco-editor").first()).toBeVisible();
  });

  test("desktop: Monaco by default", async ({ page }) => {
    test.skip(small(page), "desktop project");
    await openQ01(page);
    expect(await editorEngine(page)).toBe("monaco");
    await expect(page.locator(".cm-editor")).toHaveCount(0);
  });

  test("desktop ?editor=codemirror: scope-aware completion, hover, engine error, format + undo, run shortcut focus rule", async ({ page }) => {
    test.skip(small(page), "desktop project");
    await openQ01(page, "?editor=codemirror");
    expect(await editorEngine(page)).toBe("codemirror");
    await expect(page.locator(".monaco-editor")).toHaveCount(0);
    await page.locator(".cm-content").first().click(); // starts PostgreSQL: the live catalog replaces the warm start

    // Completion: the same expectations as the Monaco spec (sql-editor-ide.spec.ts).
    expect(await suggestAt(page, CTE("r.|"))).toEqual(["order_id", "total"]);
    expect(await suggestAt(page, "SELECT t.| FROM (SELECT product_id, SUM(quantity) AS qty FROM order_details GROUP BY product_id) t")).toEqual(["product_id", "qty"]);
    expect(await suggestAt(page, "SELECT s.| FROM orders o")).toEqual([]);
    expect(await suggestAt(page, CTE("*", "re|"))).toContain("rev");
    const scoped = await suggestAt(page, "SELECT product_n| FROM products p");
    expect(scoped).toContain("product_name");
    expect(scoped.some((l) => l.startsWith("products."))).toBe(false);
    expect(await suggestAt(page, "SELECT * FROM orders o JOIN customers c ON |")).toContain("c.customer_id = o.customer_id");
    await page.keyboard.press("Escape");

    // Hover through the API here; the tooltip at the mouse position is checked on a fresh page in the next test.
    await page.keyboard.press("Escape");
    await setEditorText(page, "SELECT p.unit_price FROM products p");
    expect(await page.evaluate(() => (window as unknown as { __dfEditors: { hoverText(o: number): string | null }[] }).__dfEditors[0].hoverText(12))).toContain("p.unit_price");

    // Engine error at PostgreSQL's position (8 → characters 7..10), even though the name repeats.
    await setEditorText(page, "SELECT nme, nme FROM customers");
    await page.getByRole("button", { name: /Run All/ }).click();
    await expect.poll(async () => (await editorDiagnostics(page)).filter((d) => d.owner === "df-engine").map((d) => `${d.from}-${d.to}`), { timeout: 60_000 }).toEqual(["7-10"]);
    await expect(page.locator(".cm-df-diag-error").first()).toHaveText("nme");

    // Shift+Alt+F formats with the PostgreSQL formatter; one undo restores the text.
    const raw = "select o.order_id, c.company_name from orders o join customers c on c.customer_id = o.customer_id where o.freight > 100";
    await setEditorText(page, raw);
    await focusEditorAt(page);
    await page.keyboard.press("Shift+Alt+KeyF");
    await expect.poll(() => getEditorText(page), { timeout: 10_000 }).toContain("SELECT o.order_id,\n       c.company_name\nFROM orders o\nJOIN customers c");
    await page.keyboard.press("ControlOrMeta+KeyZ");
    await expect.poll(() => getEditorText(page)).toBe(raw);

    // Ctrl/Cmd+Enter runs only while the editor has focus (S15).
    const count = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sqlp.exec")).reduce((n, k) => n + (JSON.parse(localStorage.getItem(k) || "[]").length || 0), 0));
    await setEditorText(page, "SELECT 1 AS one");
    await focusEditorAt(page);
    const c0 = await count();
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect.poll(count, { timeout: 30_000 }).toBe(c0 + 1);
    await page.locator("h1").first().click();
    await page.keyboard.press("ControlOrMeta+Enter");
    await page.waitForTimeout(2000);
    expect(await count()).toBe(c0 + 1);
  });

  test("desktop ?editor=codemirror: hovering a column shows its table and type", async ({ page }) => {
    test.skip(small(page), "desktop project");
    await openQ01(page, "?editor=codemirror");
    await page.locator(".cm-content").first().click();
    await setEditorText(page, "SELECT p.unit_price FROM products p");
    await page.waitForTimeout(500);
    // The word's own box (it is a bare text node inside .cm-line, so measure it with a DOM Range).
    const box = await page.evaluate(() => {
      const line = document.querySelector(".cm-line")!;
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const at = (n.textContent ?? "").indexOf("unit_price");
        if (at < 0) continue;
        const r = document.createRange();
        r.setStart(n, at);
        r.setEnd(n, at + "unit_price".length);
        const b = r.getBoundingClientRect();
        return { x: b.x, y: b.y, width: b.width, height: b.height };
      }
      throw new Error("unit_price not rendered");
    });
    await expect(async () => {
      // CodeMirror opens hover tooltips from mousemove inside the text: move in, move a little, wait out the hover delay.
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
      await page.mouse.move(box.x + box.width * 0.55, box.y + box.height / 2);
      await expect(page.locator(".cm-df-hover").first()).toContainText("p.unit_price", { timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    await expect(page.locator(".cm-df-hover").first()).toContainText("products");
  });

  test("localStorage sqlp.editor.engine=codemirror is honoured on desktop", async ({ page }) => {
    test.skip(small(page), "desktop project");
    await page.addInitScript(() => localStorage.setItem("sqlp.editor.engine", "codemirror"));
    await openQ01(page);
    expect(await editorEngine(page)).toBe("codemirror");
    await expect(page.locator(EDITOR_SELECTOR).first()).toBeVisible();
  });
});
