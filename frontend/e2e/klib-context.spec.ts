import { expect, test } from "./fixtures";

/**
 * Contextual "Concept notes" links (agent E): resolved in loadPage from data the page already carries, rendered on SSR and kept
 * on hydration and client navigation. Run against a build served by scripts/serve-dist.mjs (see e2e/klib-search.spec.ts).
 */
test.use({ serviceWorkers: "block" });

const related = (page: import("@playwright/test").Page) => page.getByTestId("klib-related");

test.describe("contextual concept-note links", () => {
  test("window functions question links the window functions concept note (in the prerendered HTML too)", async ({ page }) => {
    const res = await page.request.get("/questions/q148-rank-vs-dense-rank-product-prices");
    expect(await res.text()).toContain('href="/knowledge-library/sql/sql-window-functions"');
    await page.goto("/questions/q148-rank-vs-dense-rank-product-prices");
    const link = related(page).getByRole("link", { name: /Window functions/i });
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/\/knowledge-library\/sql\/sql-window-functions$/);
  });

  test("CTE question links the CTE concept note", async ({ page }) => {
    await page.goto("/questions/q06-customers-above-average-revenue");
    await expect(related(page).locator('a[href="/knowledge-library/sql/sql-cte"]')).toBeVisible();
    expect(await related(page).getByRole("link").count()).toBeLessThanOrEqual(4);
  });

  test("/visual/api shows API concept notes", async ({ page }) => {
    await page.goto("/visual/api");
    const links = related(page).getByRole("link");
    await expect(links.first()).toBeVisible();
    const hrefs = await links.evaluateAll((els) => els.map((e) => e.getAttribute("href")));
    expect(hrefs.length).toBeGreaterThan(0);
    expect(hrefs.length).toBeLessThanOrEqual(4);
    for (const h of hrefs) expect(h).toMatch(/^\/knowledge-library\/apis\//);
  });

  test("client navigation carries the links too (no SSR-only data)", async ({ page }) => {
    await page.goto("/questions");
    const docs: string[] = [];
    page.on("request", (r) => { if (r.resourceType() === "document") docs.push(r.url()); });
    await page.locator('a[href="/questions/q06-customers-above-average-revenue"]').first().click();
    await expect(page).toHaveURL(/q06-customers-above-average-revenue$/);
    await expect(related(page).locator('a[href="/knowledge-library/sql/sql-cte"]')).toBeVisible({ timeout: 20_000 });
    expect(docs).toEqual([]); // it was a client navigation
  });

  test("a page with nothing related shows no empty box", async ({ page }) => {
    await page.goto("/visual/charts");
    await expect(related(page)).toHaveCount(0);
  });
});
