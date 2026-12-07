import { readFileSync } from "node:fs";
import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";

// Phase 6 datasets UI against a prerendered build (E2E_BASE_URL). Runs in the desktop (1440) and mobile (390) projects.
// Only the sales dataset is named; every other assertion is driven by what the index lists, so new datasets need no change here.
// Screenshots (dark and paper) go to the run's --output folder: E2E_SHOTS=1 turns them on.

test.use({ serviceWorkers: "block" });

function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" || /hydrat/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 240)}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message.slice(0, 240)}`));
  return problems;
}
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("the prerendered HTML carries the metadata and no row data", async ({ page }) => {
  const index = await (await page.request.get("/datasets")).text();
  expect(index).toContain('href="/datasets/sales"');
  expect(index).toMatch(/\d+ tables/);
  const detail = await page.request.get("/datasets/sales");
  expect(detail.status()).toBe(200);
  const html = await detail.text();
  expect(html).toContain("<title>Sales analytics dataset");
  expect(html).toContain("2,027 rows");
  expect(html).not.toContain("<!--$!-->");
  // First customer and first product names are row data: they must arrive after mount, not in the HTML.
  expect(html).not.toContain(">Kemi Ember<");
  expect(html).not.toContain(">Ledger Notebook A5<");
  expect(html).not.toContain('data-testid="preview-table"');
});

test("index lists every dataset with table and row counts", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/datasets");
  await expect(page.getByRole("heading", { level: 1, name: "Datasets" })).toBeVisible();
  const list = page.getByTestId("dataset-list");
  const links = list.getByRole("heading", { level: 3 }).getByRole("link");
  const n = await links.count();
  expect(n).toBeGreaterThan(0);
  await expect(page.getByTestId("row-count").last()).toHaveText(`(${n} ${n === 1 ? "dataset" : "datasets"})`);
  await expect(page.getByTestId("dataset-counts")).toHaveCount(n);
  for (const t of await page.getByTestId("dataset-counts").allTextContents()) expect(t).toMatch(/^\d+ tables? · [\d,]+ rows? · \d+ outcomes?$/);
  await expect(list.getByRole("link", { name: "Sales analytics" })).toHaveAttribute("href", "/datasets/sales");
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  // Client navigation to a detail page and back to the index (the index then loads its list after mount).
  await list.getByRole("link", { name: "Sales analytics" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sales analytics" })).toBeVisible();
  // Since stage 5 the header trail (navigation.ts: Labs > Datasets) links Datasets too; use the page's own trail.
  // B-04 (stage 2): one trail per page. The page hands its items to the layout, which draws a single trail (header from md up,
  // above the content on phones), so use whichever trail is visible.
  await page.getByRole("navigation", { name: "Breadcrumb" }).locator("visible=true").getByRole("link", { name: "Datasets" }).click();
  await expect(page.getByTestId("dataset-counts")).toHaveCount(n);
  expect(problems).toEqual([]);
});

test("detail shows the dictionary, ER diagram, preview rows and outcomes, and downloads a CSV", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/datasets/sales");
  await expect(page.getByRole("heading", { level: 1, name: "Sales analytics" })).toBeVisible();
  await expect(page.getByTestId("dataset-table")).toHaveCount(5);

  const customers = page.locator("#table-customers");
  const dict = customers.getByRole("table", { name: /Data dictionary/ });
  await expect(dict.getByRole("row", { name: /region_id/ })).toContainText("references regions.region_id");
  const preview = customers.getByRole("table", { name: /First 10 of 120 rows/ });
  await expect(preview.getByRole("row")).toHaveCount(11);
  await expect(preview.getByRole("row").nth(1)).toContainText("Kemi Ember");
  // Scroll regions are keyboard reachable.
  await expect(customers.getByRole("region", { name: "Preview: customers" })).toHaveAttribute("tabindex", "0");

  // The existing mermaid ER diagram renders an SVG.
  await expect(page.locator("figure svg").first()).toBeVisible({ timeout: 30_000 });

  const outcomes = page.getByTestId("dataset-outcome");
  await expect(outcomes).toHaveCount(2);
  await expect(outcomes.nth(0).locator("pre code")).toContainText("SELECT SUM(i.quantity");
  await expect(outcomes.nth(0).getByRole("table", { name: "Answer" })).toContainText("92501.71");

  const btn = page.getByRole("button", { name: "Download orders as CSV (800 rows)" });
  // Keyboard focus shows the global focus ring.
  await btn.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(btn).toBeFocused();
  expect(await btn.evaluate((el) => el.matches(":focus-visible") && getComputedStyle(el).outlineStyle !== "none")).toBe(true);
  const [download] = await Promise.all([page.waitForEvent("download"), btn.click()]);
  expect(download.suggestedFilename()).toBe("sales_orders.csv");
  const text = readFileSync((await download.path())!, "utf8");
  const lines = text.trimEnd().split("\n");
  expect(lines[0]).toBe("order_id,customer_id,order_date,status");
  expect(lines).toHaveLength(801);
  await expect(page.locator("#table-orders").getByRole("status")).toHaveText("Downloaded sales_orders.csv: 800 rows, built in your browser.");

  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(problems).toEqual([]);
});

test("every listed dataset opens without errors or horizontal overflow", async ({ page }) => {
  test.setTimeout(240_000); // one full page load (with the mermaid diagram) per dataset
  const problems = watch(page);
  await page.goto("/datasets");
  const hrefs = await page.getByTestId("dataset-list").getByRole("heading", { level: 3 }).getByRole("link").evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
  for (const href of hrefs) {
    await page.goto(href);
    await expect(page.getByTestId("dataset-body")).toBeVisible();
    await expect(page.getByTestId("preview-table").first()).toBeVisible();
    expect(await overflow(page), href).toBeLessThanOrEqual(0);
  }
  expect(problems).toEqual([]);
});

test("an unknown dataset is a 404", async ({ page }) => {
  const res = await page.request.get("/datasets/no-such-dataset");
  expect(res.status()).toBe(404);
  await page.goto("/datasets/no-such-dataset");
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
});

test("screenshots: dark and paper", async ({ page }, info) => {
  test.skip(!process.env.E2E_SHOTS, "set E2E_SHOTS=1 to capture the rendered review");
  for (const theme of ["dark", "light"] as const) {
    await page.addInitScript((t) => localStorage.setItem("sqlp.theme", t), theme);
    for (const [name, path] of [["index", "/datasets"], ["detail", "/datasets/sales"]] as const) {
      await page.goto(path);
      if (name === "detail") await expect(page.locator("figure svg").first()).toBeVisible({ timeout: 30_000 });
      await expect(page.locator("html")).toHaveClass(theme === "light" ? /light/ : /dark/);
      await page.screenshot({ path: info.outputPath(`datasets-${name}-${theme}-${info.project.name}.png`), fullPage: true });
    }
  }
});
