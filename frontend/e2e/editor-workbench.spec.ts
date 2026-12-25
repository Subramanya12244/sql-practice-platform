import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { focusEditorAt, getEditorText, setEditorText, waitForEditor } from "./editor-helpers";
import { useCdnCache } from "./cdnCache";

// Monaco and Pyodide come from their CDN; cache them on disk for the run so a slow connection does not decide the result.
useCdnCache(test);

/**
 * Editor workbench (docs/editor-debug/briefs/E4_WORKBENCH.md) on real pages, desktop (Monaco) and mobile (CodeMirror):
 *  - SQL question page: Ctrl/⌘+K inside the editor opens the command palette (and not the site search), "Format" formats the
 *    query as one edit, axe finds nothing in the open palette.
 *  - SQL question page: the Schema tool opens in the drawer (side sheet on desktop, bottom sheet on phones within 85 % of the
 *    viewport), no horizontal page overflow, axe finds nothing in the open drawer, Escape closes it and focus returns.
 *  - Python practice page: with the Debug Studio open the workspace column stops being sticky, so the whole studio can be
 *    scrolled into view; closing the studio restores the sticky column; no horizontal overflow at 390 px.
 * Run: E2E_BASE_URL=http://localhost:5204 npx playwright test e2e/editor-workbench.spec.ts --workers=1
 */
test.describe.configure({ timeout: 180_000 });

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const axeIn = (page: Page, selector: string) => new AxeBuilder({ page }).withTags(TAGS).include(selector).analyze();
const noHorizontalOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const tools = (page: Page) => page.getByRole("group", { name: "Editor tools" }).first();

async function openQuestion(page: Page, isMobile: boolean) {
  await page.goto("/questions/q01-product-revenue/");
  // Phones show the question first; the editor is one section further (same as e2e/debug-studio.spec.ts).
  if (isMobile) await page.getByRole("navigation", { name: "Page sections" }).getByRole("link", { name: "Editor" }).click();
  await waitForEditor(page);
}

test("SQL: Ctrl/⌘+K in the editor opens the palette, Format formats the query, the palette passes axe", async ({ page, isMobile }) => {
  await openQuestion(page, isMobile);
  await setEditorText(page, "select product_name,unit_price from products where unit_price>20");
  await focusEditorAt(page);
  await page.keyboard.press("ControlOrMeta+k");

  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Search" })).toHaveCount(0); // the site search never saw the key
  const input = palette.getByRole("combobox", { name: "Type a command" });
  await expect(input).toBeFocused();
  await expect(palette.getByRole("option").first()).toBeVisible();
  const scan = await axeIn(page, '[data-testid="command-palette"]');
  expect(scan.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  expect(await noHorizontalOverflow(page)).toBe(true);

  await input.fill("format");
  await expect(palette.getByRole("option").first()).toContainText("Format");
  await page.keyboard.press("Enter");
  await expect(palette).toBeHidden();
  await expect.poll(() => getEditorText(page), { timeout: 20_000 }).toMatch(/^SELECT product_name,\n\s+unit_price\nFROM products\nWHERE unit_price > 20/);

  // The strip opens it too (phones have no Ctrl key), and Escape closes it.
  await tools(page).getByRole("button", { name: "Commands" }).click();
  await expect(palette).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();
});

test("SQL: the Schema tool opens in the drawer (bottom sheet on phones) and passes axe", async ({ page, isMobile }) => {
  // Tool panels are lazy: the page must not request the Schema tool's module before the learner opens it.
  const requested: string[] = [];
  page.on("request", (r) => { if (/editorTools\/SchemaTool|\/SchemaTool[-.]/.test(r.url())) requested.push(r.url()); });
  await openQuestion(page, isMobile);
  const schemaBtn = tools(page).getByRole("button", { name: "Schema", exact: true });
  await page.waitForTimeout(500);
  expect(requested, "no Schema tool chunk before the click").toEqual([]);
  if (isMobile) {
    // Touch: every strip button is a 44 px target, and the accessory bar sits under the editor.
    for (const b of await tools(page).getByRole("button").all()) {
      const bb = (await b.boundingBox())!;
      expect(bb.width >= 44 && bb.height >= 44, `${await b.textContent()} is 44 px`).toBe(true);
    }
    await expect(page.getByTestId("workbench-accessory")).toBeVisible();
  }
  await schemaBtn.click();
  await expect.poll(() => requested.length, { timeout: 30_000 }).toBeGreaterThan(0);

  const drawer = page.getByTestId("tool-drawer");
  await expect(drawer).toBeVisible();
  await expect(drawer).toHaveAttribute("data-layout", isMobile ? "bottom" : "side");
  await expect(drawer.getByTestId("tool-drawer-body")).toContainText(/products/i, { timeout: 60_000 });
  const vp = page.viewportSize()!;
  const box = (await drawer.boundingBox())!;
  if (isMobile) {
    expect(box.height).toBeLessThanOrEqual(vp.height * 0.85 + 1);
    expect(Math.round(box.y + box.height)).toBeLessThanOrEqual(vp.height);
    expect(box.width).toBeLessThanOrEqual(vp.width);
    const close = drawer.getByRole("button", { name: "Close Schema" });
    const cb = (await close.boundingBox())!;
    expect(cb.width >= 44 && cb.height >= 44, "44 px close target on touch").toBe(true);
  } else {
    expect(Math.round(box.x + box.width)).toBeLessThanOrEqual(vp.width);
    // The edge resizes with the keyboard.
    const edge = drawer.getByRole("separator", { name: "Resize the tool panel" });
    const before = Number(await edge.getAttribute("aria-valuenow"));
    await edge.focus();
    await page.keyboard.press("ArrowLeft");
    await expect.poll(async () => Number(await edge.getAttribute("aria-valuenow"))).toBeGreaterThan(before);
  }
  expect(await noHorizontalOverflow(page)).toBe(true);
  const scan = await axeIn(page, '[data-testid="tool-drawer"]');
  expect(scan.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);

  await drawer.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(schemaBtn).toBeFocused();
});

test("Python: with the Debug Studio open the whole studio is reachable; closed, the column stays sticky", async ({ page, isMobile }) => {
  page.on("dialog", (d) => { void d.accept(); });
  await page.goto("/practice/python/cart-line-total/");
  await waitForEditor(page);
  const column = page.locator("#workspace");
  const position = () => column.evaluate((el) => getComputedStyle(el).position);
  if (!isMobile) expect(await position()).toBe("sticky"); // lg layout unchanged while Debug is closed
  await expect(tools(page).getByRole("button", { name: "History" })).toBeVisible();

  const debugBtn = page.getByRole("button", { name: "Debug", exact: true });
  await debugBtn.click();
  const studio = page.getByTestId("debug-studio");
  await expect(studio).toBeVisible();
  await expect(column).toHaveAttribute("data-debug-open", "true");
  expect(await position()).not.toBe("sticky");

  // The studio's last control can be scrolled into view, and at the end of the page its bottom edge is on screen.
  const last = studio.locator("button:visible").last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const box = (await studio.boundingBox())!;
  expect(Math.round(box.y + box.height)).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
  expect(await noHorizontalOverflow(page)).toBe(true);

  await debugBtn.scrollIntoViewIfNeeded();
  await debugBtn.click();
  await expect(studio).toBeHidden();
  await expect(column).not.toHaveAttribute("data-debug-open", "true");
  if (!isMobile) expect(await position()).toBe("sticky");
});

test("/workspace: the exercise editor has the same workbench (palette inside the editor, History drawer)", async ({ page, isMobile }) => {
  await page.goto(`/workspace?e=${encodeURIComponent("sql:q01-product-revenue")}`);
  await expect(page.getByTestId("exercise-workspace")).toBeVisible({ timeout: 60_000 });
  if (isMobile) await page.getByRole("tab", { name: "Editor" }).click();
  await waitForEditor(page, 60_000);
  const strip = page.getByTestId("workspace-editor").getByRole("group", { name: "Editor tools" });
  await expect(strip.getByRole("button", { name: "Schema", exact: true })).toBeVisible();

  await focusEditorAt(page);
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();
  await palette.getByRole("combobox").fill("format");
  await expect(palette.getByRole("option").first()).toContainText("Format");
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();

  await strip.getByRole("button", { name: "History" }).click();
  const drawer = page.getByTestId("tool-drawer");
  await expect(drawer).toBeVisible();
  await expect(drawer).toHaveAttribute("data-layout", isMobile ? "bottom" : "side");
  expect(await noHorizontalOverflow(page)).toBe(true);
  await drawer.getByRole("button", { name: "Close History" }).click();
  await expect(drawer).toBeHidden();
});
