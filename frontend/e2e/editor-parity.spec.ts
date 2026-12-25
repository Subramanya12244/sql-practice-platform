/**
 * Cross-engine parity (docs/editor-debug/briefs/E9_MOBILE_QA.md): the same scenarios on the real SQL question page (q01) with
 * `?editor=monaco` and `?editor=codemirror`, desktop only. Each case drives the engine-agnostic `EditorApi` (window.__dfEditors) and
 * the real UI where the learner would:
 *   lint (`= NULL` warning + its quick fix, one undo) · engine error marker after a failing run · completion lists a table ·
 *   hover text for a column · Shift+Alt+F format, one undo · breakpoint gutter marks + a gutter click · execution line ·
 *   light/dark toggle keeps the editor text readable · a share link opens the code without running it · draft restored on reload.
 * An engine difference is a failing (or `test.fixme` with the reason) case, never papered over.
 *   E2E_BASE_URL=http://localhost:5209 npx playwright test e2e/editor-parity.spec.ts --project=desktop --workers=1
 */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { editorDiagnostics, editorEngine, focusEditorAt, getEditorText, setEditorText, suggestAt, waitForEditor, type Engine } from "./editor-helpers";
import { cacheCdn, useCdnCache } from "./cdnCache";

// Monaco and Pyodide come from their CDN; cache them on disk for the run so a slow connection does not decide the result.
useCdnCache(test);

test.describe.configure({ timeout: 180_000 });

const Q01 = "/questions/q01-product-revenue";

type Fix = { title: string; edits: { from: number; to: number; text: string }[] };
type Diag = { owner: string; from: number; to: number; severity: string; message: string; code?: string; version?: number; fixes?: Fix[] };
type FullApi = {
  engine: Engine;
  getValue(): string;
  getDiagnostics(): Diag[];
  hoverText?(offset: number): string | null;
  getVersion?(): number;
  applyEdits?(edits: Fix["edits"], version?: number): boolean;
  setGutterMarks?(marks: { line: number; kind: string }[]): void;
  onGutterToggle?(fn: (line: number) => void): () => void;
  setExecutionLine?(line: number | null, kind?: "current" | "exception"): void;
};
type ParityWin = { __dfEditors?: FullApi[]; __e9Toggles?: number[] };

/**
 * Open q01 with the engine forced. Monaco comes from a CDN with a 10 s budget (lib/monacoLoad.ts) and CodeMirror stands in when it
 * misses it; on a loaded machine that can happen once, so one reload is allowed (annotated) before the engine check fails.
 */
async function openQ01(page: Page, engine: Engine) {
  await page.goto(`${Q01}?editor=${engine}`);
  await waitForEditor(page);
  if (engine === "monaco" && (await editorEngine(page)) !== engine) {
    test.info().annotations.push({ type: "environment", description: "Monaco missed its CDN budget once (CodeMirror stood in); reloaded" });
    await page.reload();
    await waitForEditor(page);
  }
  expect(await editorEngine(page), `?editor=${engine} mounts ${engine}`).toBe(engine);
}

/** Contrast ratio (WCAG) of the text colour of the element that renders `word` against its first opaque ancestor background. */
function readability(page: Page, word: string) {
  return page.evaluate((w) => {
    const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const root = document.querySelector(".monaco-editor .view-lines, .cm-editor .cm-content");
    if (!root) throw new Error("no editor text");
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let host: Element | null = null;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if ((n.textContent ?? "").includes(w)) { host = n.parentElement; break; }
    if (!host) throw new Error(`${w} not rendered`);
    const fg = parse(getComputedStyle(host).color);
    let bgEl: Element | null = host;
    let bg = [255, 255, 255];
    while (bgEl) {
      const c = parse(getComputedStyle(bgEl).backgroundColor);
      if (c.length >= 3 && (c.length < 4 || c[3] > 0.5)) { bg = c.slice(0, 3); break; }
      bgEl = bgEl.parentElement;
    }
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    return { ratio: (a + 0.05) / (b + 0.05), fg: fg.join(","), bg: bg.join(",") };
  }, word);
}

for (const engine of ["monaco", "codemirror"] as const) {
  test.describe(`parity: ${engine}`, () => {
    test.beforeEach(({ page }) => { test.skip((page.viewportSize()?.width ?? 1440) < 1024, "desktop project: both engines are forced with ?editor="); });

    test("lint: `= NULL` warns (sql-lint) and the learner's quick fix applies as one undo step", async ({ page }) => {
      await openQ01(page, engine);
      const text = "SELECT product_name FROM products WHERE category_id = NULL";
      await setEditorText(page, text);
      const lint = async () => (await editorDiagnostics(page)).filter((d) => d.owner === "sql-lint") as Diag[];
      await expect.poll(async () => (await lint()).map((d) => `${(d as Diag).code}:${d.severity}`), { timeout: 15_000 }).toEqual(["sql-null-compare:warning"]);
      if (engine === "codemirror") {
        // The diagnostic's hover carries one button per fix (lib/editor/cm/diagnostics.ts).
        const mark = page.locator(".cm-df-diag-warning").first();
        const fix = page.locator(".cm-df-fix").first();
        await expect(async () => {
          const box = (await mark.boundingBox())!;
          await page.mouse.move(box.x + box.width * 0.4, box.y + box.height / 2);
          await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
          await expect(fix).toBeVisible({ timeout: 2_500 });
        }).toPass({ timeout: 25_000 });
        await expect(fix).toContainText("IS NULL");
        await fix.click();
      } else {
        // Monaco: the code action menu (Ctrl/Cmd+.) at the warning; its preferred fix is focused, Enter applies it (Monaco's
        // context view blocks pointer events on the list while it opens, so the keyboard is the reliable path).
        await focusEditorAt(page, text.indexOf("= NULL") + 1);
        await page.keyboard.press("ControlOrMeta+Period");
        const item = page.locator(".action-widget .monaco-list-row", { hasText: /IS NULL/ }).first();
        await expect(item).toBeVisible({ timeout: 10_000 });
        await page.keyboard.press("Enter");
      }
      await expect.poll(() => getEditorText(page)).toBe("SELECT product_name FROM products WHERE category_id IS NULL");
      await expect.poll(async () => (await lint()).length, { timeout: 15_000 }).toBe(0);
      await focusEditorAt(page);
      await page.keyboard.press("ControlOrMeta+KeyZ");
      await expect.poll(() => getEditorText(page)).toBe(text);
    });

    test("EditorApi contract: getDiagnostics keeps a fix and its version; hoverText answers", async ({ page }) => {
      await openQ01(page, engine);
      const text = "SELECT p.unit_price FROM products p WHERE p.category_id = NULL";
      await setEditorText(page, text);
      await expect.poll(async () => (await editorDiagnostics(page)).filter((d) => d.owner === "sql-lint").length, { timeout: 15_000 }).toBe(1);
      const d = (await editorDiagnostics(page)).find((x) => x.owner === "sql-lint") as Diag;
      expect(d.fixes?.[0]?.title ?? "", "getDiagnostics() carries the quick fix").toMatch(/IS NULL/);
      expect(typeof d.version, "getDiagnostics() carries the version the fix was computed for").toBe("number");
      const applied = await page.evaluate((diag) => (window as unknown as ParityWin).__dfEditors![0].applyEdits?.(diag.fixes![0].edits, diag.version) ?? null, d);
      expect(applied, "applyEdits accepts the fix at the diagnostic's version").toBe(true);
      const hover = await page.evaluate(() => (window as unknown as ParityWin).__dfEditors![0].hoverText?.(12) ?? null);
      expect(hover ?? "", "hoverText names the column").toContain("p.unit_price");
    });

    test("engine error marker after a failing run", async ({ page }) => {
      await openQ01(page, engine);
      await setEditorText(page, "SELECT nme, nme FROM customers");
      await page.getByRole("button", { name: /Run All/ }).click();
      await expect.poll(async () => (await editorDiagnostics(page)).filter((d) => d.owner === "df-engine").map((d) => `${d.from}-${d.to}`), { timeout: 90_000 }).toEqual(["7-10"]);
    });

    test("completion lists a known table", async ({ page }) => {
      await openQ01(page, engine);
      await focusEditorAt(page);
      await expect.poll(() => suggestAt(page, "SELECT * FROM prod|"), { timeout: 20_000 }).toContain("products");
    });

    test("hover text for a column (the hover the learner sees)", async ({ page }) => {
      await openQ01(page, engine);
      await setEditorText(page, "SELECT p.unit_price FROM products p");
      await page.waitForTimeout(300);
      if (engine === "codemirror") {
        await expect.poll(() => page.evaluate(() => (window as unknown as ParityWin).__dfEditors![0].hoverText?.(12) ?? null), { timeout: 15_000 }).toContain("p.unit_price");
        return;
      }
      // Monaco has no `hoverText` (see the contract case above): show its hover widget at the column, as sql-editor-ide.spec.ts does.
      await focusEditorAt(page, 12);
      await expect(async () => {
        await page.evaluate(() => {
          const ed = (window as unknown as { monaco: { editor: { getEditors(): { setPosition(p: object): void; focus(): void; trigger(a: string, b: string, c: unknown): void }[] } } }).monaco.editor.getEditors()[0];
          ed.setPosition({ lineNumber: 1, column: 12 });
          ed.focus();
          ed.trigger("e2e", "editor.action.showHover", {});
        });
        await expect(page.locator(".monaco-hover-content:visible").first()).toContainText("p.unit_price", { timeout: 3_000 });
      }).toPass({ timeout: 25_000 });
    });

    test("Shift+Alt+F formats, one undo restores", async ({ page }) => {
      await openQ01(page, engine);
      const raw = "select o.order_id, c.company_name from orders o join customers c on c.customer_id = o.customer_id where o.freight > 100";
      await setEditorText(page, raw);
      await focusEditorAt(page);
      await page.keyboard.press("Shift+Alt+KeyF");
      await expect.poll(() => getEditorText(page), { timeout: 15_000 }).toContain("FROM orders o\nJOIN customers c");
      await page.keyboard.press("ControlOrMeta+KeyZ");
      await expect.poll(() => getEditorText(page)).toBe(raw);
    });

    test("breakpoint gutter: setGutterMarks draws, a gutter click reports the line", async ({ page }) => {
      await openQ01(page, engine);
      await setEditorText(page, "SELECT product_name\nFROM products\nWHERE unit_price > 20\nORDER BY 1");
      await page.evaluate(() => {
        const w = window as unknown as ParityWin;
        const ed = w.__dfEditors![0];
        w.__e9Toggles = [];
        ed.onGutterToggle?.((line) => w.__e9Toggles!.push(line));
        ed.setGutterMarks?.([{ line: 2, kind: "breakpoint" }]);
      });
      const glyph = page.locator(engine === "monaco" ? ".monaco-editor .df-bp-glyph" : ".cm-editor .cm-df-bp");
      await expect(glyph.first()).toBeVisible({ timeout: 10_000 });
      await expect(glyph).toHaveCount(1);

      // Click the breakpoint gutter beside line 3 (found by its rendered text: Monaco draws lines out of DOM order). Turning the
      // glyph margin on relayouts Monaco, so measure until two readings agree.
      const measure = () => page.evaluate((eng) => {
        const want = "WHERE unit_price > 20";
        const lines = [...document.querySelectorAll(eng === "codemirror" ? ".cm-editor .cm-line" : ".monaco-editor .view-line")];
        const line = lines.find((l) => (l.textContent ?? "").replace(/ /g, " ").trim() === want)?.getBoundingClientRect();
        if (!line) throw new Error("line 3 not rendered");
        const gutter = document.querySelector(eng === "codemirror" ? ".cm-df-bp-gutter" : ".monaco-editor .glyph-margin")!.getBoundingClientRect();
        return { x: gutter.x + gutter.width / 2, y: line.y + line.height / 2 };
      }, engine);
      // The page can still shift under a loaded machine (late content above the editor), so a click that lands on another line
      // is measured and tried again; the listener only records, so a stray click changes nothing.
      await expect(async () => {
        await page.evaluate(() => { (window as unknown as ParityWin).__e9Toggles = []; });
        let point = await measure();
        for (let i = 0; i < 10; i++) {
          await page.waitForTimeout(250);
          const again = await measure();
          if (again.x === point.x && again.y === point.y) break;
          point = again;
        }
        await page.mouse.click(point.x, point.y);
        await expect.poll(() => page.evaluate(() => (window as unknown as ParityWin).__e9Toggles), { timeout: 2_000 }).toEqual([3]);
      }).toPass({ timeout: 20_000 });

      await page.evaluate(() => (window as unknown as ParityWin).__dfEditors![0].setGutterMarks?.([]));
      await expect(glyph).toHaveCount(0);
    });

    test("execution line: setExecutionLine highlights and clears", async ({ page }) => {
      await openQ01(page, engine);
      await setEditorText(page, "SELECT 1\nFROM products\nLIMIT 1");
      await page.evaluate(() => (window as unknown as ParityWin).__dfEditors![0].setExecutionLine?.(2));
      const line = page.locator(".df-exec-line");
      await expect(line.first()).toBeVisible();
      if (engine === "codemirror") await expect(line.first()).toHaveText("FROM products");
      await page.evaluate(() => (window as unknown as ParityWin).__dfEditors![0].setExecutionLine?.(null));
      await expect(line).toHaveCount(0);
    });

    test("light/dark toggle keeps the editor text readable", async ({ page }) => {
      await openQ01(page, engine);
      await setEditorText(page, "SELECT product_name FROM products");
      await page.waitForTimeout(300);
      const theme = () => page.evaluate(() => `${document.documentElement.className}|${document.documentElement.dataset.theme ?? ""}|${document.documentElement.style.colorScheme}`);
      const before = await readability(page, "product_name");
      const themeBefore = await theme();
      await page.getByRole("button", { name: "Toggle light or dark theme" }).first().click();
      await expect.poll(theme).not.toBe(themeBefore);
      await page.waitForTimeout(500);
      const after = await readability(page, "product_name");
      test.info().annotations.push({ type: "contrast", description: `${engine}: before ${before.ratio.toFixed(2)} (${before.fg} on ${before.bg}), after ${after.ratio.toFixed(2)} (${after.fg} on ${after.bg})` });
      expect(before.ratio, `before toggle: ${before.fg} on ${before.bg}`).toBeGreaterThanOrEqual(4.5);
      expect(after.ratio, `after toggle: ${after.fg} on ${after.bg}`).toBeGreaterThanOrEqual(4.5);
      expect(after.bg, "the editor background follows the theme").not.toBe(before.bg);
    });

    test("a share link opens the code without running it", async ({ page, browser, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await openQ01(page, engine);
      const shared = `-- parity ${engine}\nSELECT product_name FROM products WHERE unit_price > 40;`;
      await setEditorText(page, shared);
      await page.getByRole("button", { name: "Share code as a link" }).click();
      await expect(page.getByText(/Share link copied/)).toBeVisible();
      const link = new URL(await page.evaluate(() => navigator.clipboard.readText()));
      const other = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await cacheCdn(other); // a second context: give it the same CDN cache as the test's own
      try {
        const p2 = await other.newPage();
        await p2.addInitScript(() => { try { localStorage.setItem("df.help.v1", JSON.stringify({ version: 1, onboarding: "skipped", tours: {} })); } catch { /* */ } });
        await p2.goto(`${link.origin}${link.pathname}?editor=${engine}${link.hash}`);
        await waitForEditor(p2);
        expect(await editorEngine(p2)).toBe(engine);
        await expect.poll(() => getEditorText(p2), { timeout: 20_000 }).toBe(shared);
        await expect(p2.getByText(/Nothing has run/)).toBeVisible();
        expect(await p2.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("sqlp.exec.")))).toBe(false);
      } finally {
        await other.close();
      }
    });

    test("the draft is restored after a reload", async ({ page }) => {
      await openQ01(page, engine);
      const draft = `SELECT product_name -- draft ${engine}\nFROM products\nLIMIT 2`;
      await setEditorText(page, draft);
      const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("sqlp.public.progress") || "{}")?.questions?.["1"]?.lastSql ?? null);
      await expect.poll(saved, { timeout: 15_000 }).toBe(draft);
      await page.reload();
      await waitForEditor(page);
      expect(await editorEngine(page)).toBe(engine);
      await expect.poll(() => getEditorText(page), { timeout: 15_000 }).toBe(draft);
    });

    test("Tab focus toggle: the platform key, then Tab leaves the editor without typing", async ({ page }) => {
      // Monaco's binding is Ctrl+Shift+M on macOS and Ctrl+M elsewhere; lib/editor/cm/keymap.ts binds the same keys.
      await openQ01(page, engine);
      const text = "SELECT 1";
      await setEditorText(page, text);
      await focusEditorAt(page);
      await page.keyboard.press(process.platform === "darwin" ? "Control+Shift+KeyM" : "Control+KeyM");
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => !!document.activeElement?.closest(".monaco-editor, .cm-editor")), "focus left the editor").toBe(false);
      expect(await getEditorText(page), "Tab did not indent").toBe(text);
    });

    test("SQL Debug starts and the execution line follows Step over", async ({ page }) => {
      await openQ01(page, engine);
      await setEditorText(page, "SELECT product_name, unit_price\nFROM products\nWHERE unit_price > 20\nORDER BY unit_price DESC;");
      await page.getByRole("button", { name: "Debug", exact: true }).click();
      const studio = page.getByTestId("debug-studio");
      const status = page.getByTestId("debug-status");
      await expect(studio).toBeVisible();
      await expect(status).toContainText(/Stage 1 of \d+|error/i, { timeout: 120_000 });
      const text = (await status.textContent()) ?? "";
      const detail = /error/i.test(text) ? ((await studio.innerText()).match(/DebuggerError[^\n]*/)?.[0] ?? "") : "";
      expect(text, `SQL Debug on ${engine}: ${detail}`).toMatch(/Stage 1 of \d+/);
      await studio.getByRole("button", { name: "Step over" }).click();
      await expect(status).toContainText(/Stage 2 of \d+/);
      // The stage's clause is highlighted in the editor (both adapters draw the same class).
      await expect(page.locator(".df-inspect-range, .df-exec-line").first()).toBeVisible();
    });
  });
}
